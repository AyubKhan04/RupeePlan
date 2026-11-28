"""RupeeRoute API.

Run locally:  uvicorn app.main:app --reload --port 8000
"""

from __future__ import annotations

import os

from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from . import account, admin, ai, gold_feed, live_fares, voice, whatsapp
from .app_store import EVENT_NAMES, AppStore
from .engine import scam, tools
from .engine.planner import build_all, solve_goal
from .engine import travel
from .rates_store import RatesStore
from .travel_schemas import TripRequest
from .travel_store import TravelStore
from .schemas import (
    EventRequest,
    FeedbackRequest,
    GoalRequest,
    LoanInvestRequest,
    PlanCodeRequest,
    PlanRequest,
    RentBuyRequest,
    SavedAnswers,
    RetirementRequest,
    ScamCheckRequest,
    TripSaveRequest,
    TtsRequest,
)
from .security import SecurityHeadersMiddleware, SlidingWindowLimiter, client_ip

PLAN_REQUESTS_PER_MINUTE = int(os.environ.get("PLAN_REQUESTS_PER_MINUTE", "120"))


def create_app(store: RatesStore | None = None, app_store: AppStore | None = None, travel_store: TravelStore | None = None) -> FastAPI:
    docs = os.environ.get("ENABLE_API_DOCS") == "1"
    app = FastAPI(
        title="RupeeRoute API",
        version="0.1.0",
        docs_url="/api/docs" if docs else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if docs else None,
    )
    app.state.rates_store = store or RatesStore()
    app.state.app_store = app_store or AppStore(app.state.rates_store.db_path)
    app.state.travel_store = travel_store or TravelStore(app.state.rates_store.db_path)
    app.state.account_store = account.AccountStore(app.state.rates_store.db_path)
    app.state.plan_limiter = SlidingWindowLimiter(limit=PLAN_REQUESTS_PER_MINUTE, window=60)
    app.state.code_create_limiter = SlidingWindowLimiter(limit=20, window=60 * 60)
    app.state.code_lookup_limiter = SlidingWindowLimiter(limit=30, window=60)
    app.state.feedback_limiter = SlidingWindowLimiter(limit=10, window=60 * 60)
    app.state.event_limiter = SlidingWindowLimiter(limit=120, window=60)
    app.state.ai_counter = ai.make_counter()
    app.state.voice_counter = voice.make_counter()
    app.state.ai_cache = {}  # (lang, sha256 of text) -> opinion; identical messages are only checked once

    origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
    app.add_middleware(SecurityHeadersMiddleware)

    if store is None:  # the real server, not a test
        gold_feed.start(app.state.rates_store)
        account.start_reminders(app.state.account_store)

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

    # ------------------------------------------------------------ Week 5

    @app.post("/api/scam-check")
    def scam_check(req: ScamCheckRequest, request: Request) -> dict:
        limited(request)
        out = scam.check_rules(req.text)
        out["ai"] = None
        out["ai_available"] = ai.enabled()
        if req.use_ai and ai.enabled():
            key = voice.cache_key(req.text.strip(), req.lang)
            cache = request.app.state.ai_cache
            if key in cache or request.app.state.ai_counter.take(client_ip(request)):
                opinion = cache[key] if key in cache else ai.scam_opinion(req.text, req.lang)
                if opinion and key not in cache:
                    if len(cache) >= 500:
                        cache.pop(next(iter(cache)))
                    cache[key] = opinion
                if opinion:
                    # The AI can only add warning signs or raise the level.
                    out["flags"] = list(dict.fromkeys(out["flags"] + opinion["flags"]))
                    out["level"] = scam.higher(scam.level_for(out["flags"]), scam.higher(out["level"], opinion["level"]))
                    out["ai"] = {"level": opinion["level"], "explanation": opinion["explanation"]}
            else:
                out["ai_limited"] = True
        return out

    @app.post("/api/plan-codes", status_code=201)
    def make_code(req: PlanCodeRequest, request: Request) -> dict:
        if not request.app.state.code_create_limiter.hit(client_ip(request)):
            raise HTTPException(status_code=429, detail="Too many codes. Please try again later.")
        try:
            if req.kind == "plan":
                data = SavedAnswers.model_validate(req.data).model_dump(exclude_none=True)
            else:
                trip = TripRequest.model_validate(req.data)
                travel.plan_trip(trip, request.app.state.travel_store.current())  # unknown places are rejected
                data = trip.model_dump()
        except (ValidationError, ValueError) as exc:
            raise HTTPException(status_code=422, detail="Invalid plan") from exc
        code = request.app.state.app_store.create_code(req.kind, data)
        return request.app.state.app_store.get_code(code)

    @app.get("/api/plan-codes/{code}")
    def open_code(code: str, request: Request) -> dict:
        if not request.app.state.code_lookup_limiter.hit(client_ip(request)):
            raise HTTPException(status_code=429, detail="Too many tries. Please wait a minute.")
        if len(code) > 20:
            raise HTTPException(status_code=404, detail="Code not found")
        found = request.app.state.app_store.get_code(code)
        if not found:
            raise HTTPException(status_code=404, detail="Code not found")
        return found

    @app.post("/api/feedback", status_code=201)
    def feedback(req: FeedbackRequest, request: Request) -> dict:
        if not request.app.state.feedback_limiter.hit(client_ip(request)):
            raise HTTPException(status_code=429, detail="Thank you! You have sent a lot of feedback already.")
        comment = " ".join(req.comment.split())
        request.app.state.app_store.add_feedback(req.page, req.vote, comment, req.lang)
        return {"ok": True}

    @app.post("/api/events", status_code=204, response_class=Response)
    def event(req: EventRequest, request: Request) -> Response:
        if req.name not in EVENT_NAMES:
            raise HTTPException(status_code=422, detail="Unknown event")
        if request.app.state.event_limiter.hit(client_ip(request)):
            request.app.state.app_store.count_event(req.name)
        return Response(status_code=204)

    # ------------------------------------------------------------ Week 6: travel

    @app.get("/api/travel/places")
    def travel_places(request: Request) -> dict:
        doc = request.app.state.travel_store.current()
        return {"places": travel.places_list(doc), "updated_on": doc.updated_on.isoformat()}

    @app.post("/api/travel/plan")
    def travel_plan(req: TripRequest, request: Request) -> dict:
        limited(request)
        try:
            live = live_fares.live_fare if live_fares.enabled() else None
            return travel.plan_trip(req, request.app.state.travel_store.current(), live_fare=live)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @app.post("/api/travel/save")
    def travel_save(req: TripSaveRequest, request: Request) -> dict:
        limited(request)
        fixed = request.app.state.rates_store.current().fixed
        return travel.save_for_trip(req.target, req.months, fixed["bank_rd"].rate, fixed["savings"].rate)

    # ------------------------------------------------------------ Week 7: voice

    @app.get("/api/voice/status")
    def voice_status() -> dict:
        on = voice.enabled()
        return {"stt": on, "tts_langs": sorted(voice.SARVAM_LANGS) if on else []}

    def voice_allowed(request: Request) -> None:
        if not voice.enabled():
            raise HTTPException(status_code=503, detail="Voice service is not switched on")
        if not request.app.state.voice_counter.take(client_ip(request)):
            raise HTTPException(status_code=429, detail="Daily voice limit reached")

    @app.post("/api/voice/stt")
    async def voice_stt(request: Request, file: UploadFile = File(...), lang: str = Form("en")) -> dict:
        limited(request)
        if not voice.enabled():
            raise HTTPException(status_code=503, detail="Voice service is not switched on")
        audio = await file.read(voice.MAX_AUDIO_BYTES + 1)
        if len(audio) > voice.MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail="Recording too long")
        if not (file.content_type or "").startswith("audio/"):
            raise HTTPException(status_code=415, detail="Not audio")
        voice_allowed(request)
        text = voice.speech_to_text(audio, file.content_type or "audio/webm", lang if lang.isalpha() else "en")
        if text is None:
            raise HTTPException(status_code=502, detail="Couldn't understand the recording")
        return {"text": text}

    @app.post("/api/voice/tts")
    def voice_tts(req: TtsRequest, request: Request) -> Response:
        limited(request)
        if not voice.enabled() or req.lang not in voice.SARVAM_LANGS:
            raise HTTPException(status_code=503, detail="Read aloud is not available for this language")
        key = voice.cache_key(req.text, req.lang)
        audio = voice.tts_cache.get(key)
        if audio is None:
            voice_allowed(request)
            audio = voice.text_to_speech(req.text, req.lang)
            if audio is None:
                raise HTTPException(status_code=502, detail="Read aloud failed")
            voice.tts_cache.put(key, audio)
        return Response(content=audio, media_type="audio/wav", headers={"Cache-Control": "private, max-age=3600"})

    @app.get("/api/about")
    def about(request: Request) -> dict:
        """What the "How we calculate" page shows: live rates, sources and which optional services are on."""
        doc = request.app.state.rates_store.current()
        return {"rates": doc.model_dump(mode="json"), "ai_scam_check": ai.enabled()}

    app.include_router(admin.router)
    app.include_router(whatsapp.router)
    app.include_router(account.router)
    return app


app = create_app()
