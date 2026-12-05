"""Uma porta por perfil: cada classe só aceita o próprio papel."""
from ninja.security import SessionAuth

PAPEIS_COM_2FA = ("painel", "guarnicao")


class _AuthPapel(SessionAuth):
    papel: str = ""

    def authenticate(self, request, key):
        usuario = request.user
        if usuario.is_authenticated and usuario.papel == self.papel and self.exigencia_extra(request, usuario):
            return usuario
        return None

    def exigencia_extra(self, request, usuario) -> bool:
        return True


class AuthProtegida(_AuthPapel):
    papel = "protegida"


class AuthSubmetida(_AuthPapel):
    papel = "submetida"


class AuthPainel(_AuthPapel):
    papel = "painel"

    def exigencia_extra(self, request, usuario) -> bool:
        return usuario.is_verified()


class AuthGuarnicao(_AuthPapel):
    papel = "guarnicao"

    def exigencia_extra(self, request, usuario) -> bool:
        return usuario.is_verified()


class AuthApresentador(AuthPainel):
    def exigencia_extra(self, request, usuario) -> bool:
        return usuario.is_verified() and usuario.apresentador


class AuthQualquer(SessionAuth):
    def authenticate(self, request, key):
        u = request.user
        if not u.is_authenticated:
            return None
        if u.papel in PAPEIS_COM_2FA and not u.is_verified():
            return None
        return u
