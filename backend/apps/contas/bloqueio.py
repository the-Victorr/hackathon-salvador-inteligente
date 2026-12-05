from django.http import JsonResponse


def resposta_bloqueio(request, *args, **kwargs):
    return JsonResponse({"detail": "Muitas tentativas. Aguarde 15 minutos."}, status=429)
