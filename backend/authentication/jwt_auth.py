"""Custom JWT authentication that enforces per-user token_version.

If a user's token_version has changed since a token was issued, any token
carrying the old version will be rejected. This allows us to instantly
invalidate all existing tokens when authentication-critical details change
(e.g. email, username, password, status, or role).
"""

from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


class VersionedJWTAuthentication(JWTAuthentication):
    """JWT auth that rejects tokens with an outdated token_version.

    Tokens issued *before* we added the token_version claim won't have this
    field. We treat those as version 0 so that once a user's token_version is
    incremented to 1, all old tokens are automatically considered revoked.
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)

        # Old tokens may not carry token_version at all; treat that as 0.
        raw_token_version = validated_token.get("token_version", 0)
        user_version = getattr(user, "token_version", 0)

        try:
            token_version = int(raw_token_version)
            user_version_int = int(user_version)
        except (TypeError, ValueError):
            # If parsing fails, be safe and reject the token
            raise AuthenticationFailed(  # pylint: disable = raise-missing-from
                "Invalid token version.", code="invalid_token_version"
            )

        if token_version != user_version_int:
            raise AuthenticationFailed("Token has been revoked.", code="token_revoked")

        return user
