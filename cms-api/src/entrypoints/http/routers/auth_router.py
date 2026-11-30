"""Authentication router (login, register, me)."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse

from application.use_cases.auth import ChangePassword, LoginUser, RegisterUser
from entrypoints.http.dependencies import (
    get_password_hasher,
    get_settings,
    get_token_service,
    get_user_repo,
    require_admin,
)
from entrypoints.http.schemas import (
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    serialize_user,
    token_response,
)

auth_router = APIRouter(prefix="/api/v1/auth")


@auth_router.post("/login")
async def login(
    body: LoginRequest,
    user_repo=Depends(get_user_repo),
    password_hasher=Depends(get_password_hasher),
    token_service=Depends(get_token_service),
) -> JSONResponse:
    result = LoginUser(
        user_repo=user_repo,
        password_hasher=password_hasher,
        token_service=token_service,
    ).execute(body.email, body.password)
    # result["user"] is a User domain entity from _auth_response
    user = result["user"]
    access_token = result["access_token"]
    return JSONResponse(content=token_response(access_token, user))


@auth_router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(
    body: RegisterRequest,
    settings=Depends(get_settings),
    user_repo=Depends(get_user_repo),
    password_hasher=Depends(get_password_hasher),
    token_service=Depends(get_token_service),
) -> JSONResponse:
    result = RegisterUser(
        user_repo=user_repo,
        password_hasher=password_hasher,
        token_service=token_service,
        allow_registration=settings.allow_registration,
    ).execute(body.email, body.username, body.password, body.display_name)
    user = result["user"]
    access_token = result["access_token"]
    return JSONResponse(content=token_response(access_token, user), status_code=status.HTTP_201_CREATED)


@auth_router.get("/me")
async def me(
    current_user=Depends(require_admin),
) -> JSONResponse:
    return JSONResponse(content=serialize_user(current_user))


@auth_router.patch("/password")
async def change_password(
    body: ChangePasswordRequest,
    current_user=Depends(require_admin),
    user_repo=Depends(get_user_repo),
    password_hasher=Depends(get_password_hasher),
) -> JSONResponse:
    ChangePassword(user_repo=user_repo, password_hasher=password_hasher).execute(
        current_user, body.current_password, body.new_password
    )
    return JSONResponse(content={"status": "password_updated"})
