from importlib import import_module

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings
from django.utils import timezone
from django_otp import DEVICE_ID_SESSION_KEY

from apps.contas.auth import PAPEIS_COM_2FA
from apps.contas.middleware import CHAVE as CHAVE_ULTIMO_USO
from apps.contas.middleware import LIMITE_INATIVIDADE_S

from .despacho import GRUPO_PAINEL, GRUPO_TODOS, grupo_usuario


class CanalUsuario(AsyncJsonWebsocketConsumer):
    """Cada usuário escuta só o próprio grupo (e o painel, o grupo do painel). O cliente só pode mandar ping."""

    async def connect(self):
        usuario = self.scope.get("user")
        if not usuario or not usuario.is_authenticated:
            await self.close(code=4401)
            return
        if usuario.papel in PAPEIS_COM_2FA and not self.scope["session"].get(DEVICE_ID_SESSION_KEY):
            await self.close(code=4401)
            return
        self.grupos = [grupo_usuario(usuario.id), GRUPO_TODOS] + ([GRUPO_PAINEL] if usuario.papel == "painel" else [])
        for g in self.grupos:
            await self.channel_layer.group_add(g, self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        for g in getattr(self, "grupos", []):
            await self.channel_layer.group_discard(g, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if content != {"tipo": "ping"}:
            await self.close(code=4400)
            return
        if not await self._sessao_valida():
            await self.close(code=4401)
            return
        await self.send_json({"tipo": "pong"})

    @database_sync_to_async
    def _sessao_valida(self) -> bool:
        """Relê a sessão a cada ping: logout ou inatividade do painel derrubam o canal."""
        chave = self.scope["session"].session_key
        if not chave:
            return False
        dados = import_module(settings.SESSION_ENGINE).SessionStore(session_key=chave).load()
        if str(dados.get("_auth_user_id")) != str(self.scope["user"].id):
            return False
        if self.scope["user"].papel in PAPEIS_COM_2FA:
            ultimo = dados.get(CHAVE_ULTIMO_USO)
            if not dados.get(DEVICE_ID_SESSION_KEY) or ultimo is None:
                return False
            if timezone.now().timestamp() - ultimo > LIMITE_INATIVIDADE_S:
                return False
        return True

    async def enviar(self, evento):
        await self.send_json(evento["payload"])
