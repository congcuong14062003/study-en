import asyncio
from aiohttp import web
import edge_tts

slots = asyncio.Semaphore(6)


async def speak(request):
    body = await request.json()
    text, voice = body["text"], body["voice"]
    if not 0 < len(text) <= 4000:
        raise web.HTTPBadRequest()
    try:
        async with asyncio.timeout(25), slots:
            stream = edge_tts.Communicate(text, voice, rate="-5%")
            data = bytearray()
            async for chunk in stream.stream():
                if chunk["type"] == "audio":
                    data.extend(chunk["data"])
            if data:
                return web.Response(body=bytes(data), content_type="audio/mpeg")
    except Exception as error:
        print(type(error).__name__, flush=True)
    raise web.HTTPBadGateway()


app = web.Application(client_max_size=65536)
app.router.add_post("/", speak)
web.run_app(app, port=8080, access_log=None)
