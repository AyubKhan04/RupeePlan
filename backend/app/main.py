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
from .schemas import GoalRequest, PlanRequest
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

    app.include_router(admin.router)
    return app


app = create_app()
