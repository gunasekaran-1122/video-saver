from rest_framework_simplejwt.authentication import JWTAuthentication


class QueryParamOrHeaderJWTAuthentication(JWTAuthentication):
    """
    Extends SimpleJWT to allow authenticating via `Authorization: Bearer <token>` header
    OR via query parameters: `?token=<jwt_access_token>` or `?access_token=<jwt_access_token>`.
    This enables direct browser navigation/downloads (e.g. streaming /file/ or export files)
    while strictly validating the JWT token and user identity.
    """

    def authenticate(self, request):
        header = self.get_header(request)
        if header is None:
            raw_token = request.query_params.get("token") or request.query_params.get("access_token")
            if raw_token is None:
                return None
            if isinstance(raw_token, str):
                raw_token = raw_token.encode("utf-8")
        else:
            raw_token = self.get_raw_token(header)
            if raw_token is None:
                return None

        validated_token = self.get_validated_token(raw_token)
        return self.get_user(validated_token), validated_token
