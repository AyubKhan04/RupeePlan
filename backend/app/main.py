"""RupeeRoute API.

Run locally:  uvicorn app.main:app --reload --port 8000
"""

from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from . import admin
from .engine.planner import build_all, solve_goal
from .rates_store import RatesStore
from .engine import tools
from .schemas import GoalRequest, LoanInvestRequest, PlanRequest, RentBuyRequest, RetirementRequest
from .security import SecurityHeadersMiddleware, SlidingWindowLimiter, client_ip

PLAN_REQUESTS_PER_MINUTE = int(os.environ.get("PLAN_REQUESTS_PER_MINUTE", "120"))


def create_app(store: RatesStore | None = None) -> FastAPI:
    docs = os.environ.get("ENABLE_API_DOCS") == "1"
    app = FastAPI(
        title="RupeeRoute API",
        version="0.1.0",
        docs_url="/api/docs" if docs else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if docs else None,
    )
    app.state.rates_store = store or RatesStore()
    app.state.plan_limiter = SlidingWindowLimiter(limit=PLAN_REQUESTS_PER_MINUTE, window=60)

    origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
    app.add_middleware(SecurityHeadersMiddleware)

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True}

    @app.get("/api/rates")
    def rates(request: Request) -> dict:
        return request.app.state.rates_store.current().model_dump(mode="json")

    @app.post("/api/plan")
    def plan(req: PlanRequest, request: Request) -> dict:
        if not request.app.state.plan_limiter.hit(client_ip(request)):
            raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute.")
        return build_all(req, request.app.state.rates_store.current())

    @app.post("/api/goal")
    def goal(req: GoalRequest, request: Request) -> dict:
        if not request.app.state.plan_limiter.hit(client_ip(request)):
            raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute.")
        return solve_goal(req, request.app.state.rates_store.current())

    def limited(request: Request) -> None:
        if not request.app.state.plan_limiter.hit(client_ip(request)):
            raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute.")

    @app.post("/api/tools/retirement-income")
    def retirement(req: RetirementRequest, request: Request) -> dict:
        limited(request)
        return tools.retirement_income(req.corpus, req.monthly_need, req.tax, request.app.state.rates_store.current())

    @app.post("/api/tools/rent-or-buy")
    def rent_buy(req: RentBuyRequest, request: Request) -> dict:
        limited(request)
        return tools.rent_or_buy(**req.model_dump())

    @app.post("/api/tools/loan-or-invest")
    def loan_invest(req: LoanInvestRequest, request: Request) -> dict:
        limited(request)
        rates = request.app.state.rates_store.current()
        # Expected return depends on comfort with risk: debt fund, hybrid, or index fund (normal case, 10 years).
        product = {0: "debt_fund", 1: "hybrid_fund", 2: "index_fund"}[req.risk]
        ret = rates.market[product].returns["10"].normal
        try:
            out = tools.loan_or_invest(req.balance, req.loan_rate, req.months_left, req.extra, req.extra_type, ret,
                                       req.tax, rates, product)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        out["product"] = product
        return out

    @app.get("/api/tools/gold")
    def gold(request: Request) -> dict:
        return tools.gold_indicator(request.app.state.rates_store.current())

    app.include_router(admin.router)
    return app


app = create_app()
