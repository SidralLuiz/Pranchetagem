# OCR service

## Local

Use Python 3.11 or newer, create a virtual environment, install `requirements.txt`, and run `uvicorn main:app --host 127.0.0.1 --port 8000` from this directory. The Vite development server proxies `/api/ocr` to this service.

Set `APP_ORIGINS` to a comma-separated exact origin allowlist. The local defaults permit only `localhost:5173` and `127.0.0.1:5173`; production must replace them with the deployed PWA origin.

## Railway deployment preparation

Create a separate Railway service with this directory as its root. The Dockerfile runs as a non-root user and binds to Railway's `PORT`; `railway.toml` configures the health check. Set `APP_ORIGINS` to the exact HTTPS origin of the PWA. Set the frontend's `VITE_OCR_API_URL` to the Railway HTTPS URL ending in `/api/ocr`.

Before production traffic, configure the Railway ingress/request-size cap, CPU and memory limits, and a shared rate limit if using multiple replicas. The in-process limiter allows five OCR requests per minute per client address and two simultaneous OCR jobs per process; it is a baseline, not a distributed quota. Confirm Railway's trusted proxy behavior before enabling forwarded client-IP headers. Never trust arbitrary client-supplied `X-Forwarded-For` values, and do not set `FORWARDED_ALLOW_IPS=*` without a verified trusted ingress boundary.

Images are not persisted. Only JPEG, PNG, and WebP are accepted, at up to 10 MB and 25 megapixels. The service returns recognized text, so the client must continue treating it as untrusted input. Do not place service-role credentials in this service; it does not need them.

The service is prepared for deployment but is not published. Validate the health check, origin allowlist, rate limits, upload limits, and OCR latency in staging before routing production traffic.