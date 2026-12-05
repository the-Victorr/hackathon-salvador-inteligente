from django.urls import path

from .consumers import CanalUsuario

websocket_urlpatterns = [path("ws/", CanalUsuario.as_asgi())]
