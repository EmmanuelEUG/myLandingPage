"""RFC 9457 (application/problem+json) global exception handlers."""
from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from domain.errors import (
    ConflictError,
    ForbiddenError,
    MediaRejectedError,
    NotFoundError,
    UnauthorizedError,
    ValidationDomainError,
)

PROBLEM_JSON = "application/problem+json"


def _problem(status: int, title: str, detail: str, extra: dict | None = None) -> JSONResponse:
    body: dict = {
        "type": f"https://httpstatuses.com/{status}",
        "title": title,
        "status": status,
        "detail": detail,
    }
    if extra:
        body.update(extra)
    headers = {"Content-Type": PROBLEM_JSON}
    return JSONResponse(content=body, status_code=status, headers=headers)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(NotFoundError)
    async def not_found_handler(request: Request, err: NotFoundError) -> JSONResponse:
        return _problem(404, "Not Found", str(err))

    @app.exception_handler(ConflictError)
    async def conflict_handler(request: Request, err: ConflictError) -> JSONResponse:
        return _problem(409, "Conflict", str(err))

    @app.exception_handler(ValidationDomainError)
    async def validation_handler(request: Request, err: ValidationDomainError) -> JSONResponse:
        return _problem(422, "Unprocessable Entity", str(err))

    @app.exception_handler(UnauthorizedError)
    async def unauthorized_handler(request: Request, err: UnauthorizedError) -> JSONResponse:
        headers = {
            "Content-Type": PROBLEM_JSON,
            "WWW-Authenticate": "Bearer",
        }
        body = {
            "type": "https://httpstatuses.com/401",
            "title": "Unauthorized",
            "status": 401,
            "detail": str(err),
        }
        return JSONResponse(content=body, status_code=401, headers=headers)

    @app.exception_handler(ForbiddenError)
    async def forbidden_handler(request: Request, err: ForbiddenError) -> JSONResponse:
        return _problem(403, "Forbidden", str(err))

    @app.exception_handler(MediaRejectedError)
    async def media_rejected_handler(request: Request, err: MediaRejectedError) -> JSONResponse:
        msg = str(err)
        if "exceeds maximum" in msg.lower():
            return _problem(413, "Payload Too Large", msg)
        return _problem(415, "Unsupported Media Type", msg)

    @app.exception_handler(RequestValidationError)
    async def pydantic_validation_handler(
        request: Request, err: RequestValidationError
    ) -> JSONResponse:
        return _problem(422, "Unprocessable Entity", str(err.errors()))

    @app.exception_handler(Exception)
    async def generic_handler(request: Request, err: Exception) -> JSONResponse:
        return _problem(500, "Internal Server Error", "An unexpected error occurred.")
