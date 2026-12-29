from fastapi import HTTPException, params
from utils.mistral import MistralNotConfiguredError, caller_credentials


def require_caller() -> None:
    try:
        credentials = caller_credentials()
    except MistralNotConfiguredError as error:
        raise HTTPException(status_code=401, detail="Sign in required") from error
    if credentials is None:
        raise HTTPException(status_code=401, detail="Sign in required")


dependencies: tuple[params.Depends, ...] = (params.Depends(require_caller),)
