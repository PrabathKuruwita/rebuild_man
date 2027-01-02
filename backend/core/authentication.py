from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


class ApprovedUserJWTAuthentication(JWTAuthentication):
    """
    Refuse tokens that belong to an ORG_ADMIN who is pending or rejected.

    Login already checks this, but a token can outlive the decision,
    for example when it was issued before the account was rejected.
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if user.role == 'ORG_ADMIN' and user.approval_status != 'APPROVED':
            raise AuthenticationFailed('Your account is not approved.', code='not_approved')
        return user
