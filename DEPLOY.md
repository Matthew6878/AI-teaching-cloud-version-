# AI Professor — Google Cloud Run Deployment Guide

---

## Prerequisites

Before starting, make sure you have:
- A **Google Cloud account** → https://console.cloud.google.com
- A **Gemini API key** → https://aistudio.google.com/apikey
- **Docker Desktop** installed → https://www.docker.com/products/docker-desktop
- **Google Cloud CLI (gcloud)** installed → https://cloud.google.com/sdk/docs/install

---

## Step 1 — Install & Set Up Google Cloud CLI

Download and install from: https://cloud.google.com/sdk/docs/install

After installing, open your terminal and run:

```bash
gcloud init
```

This will:
- Open a browser to log in to your Google account
- Ask you to select or create a Google Cloud project

---

## Step 2 — Create a Google Cloud Project (if you don't have one)

```bash
gcloud projects create ai-professor-app --name="AI Professor"
gcloud config set project ai-professor-app
```

> Replace `ai-professor-app` with any unique project ID you like.

---

## Step 3 — Enable Required Google Cloud APIs

```bash
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com
```

Wait about 1–2 minutes for the APIs to activate.

---

## Step 4 — Authenticate Docker with Google Cloud

```bash
gcloud auth configure-docker
```

---

## Step 5 — Build the Docker Image

Navigate to your project folder in the terminal, then run:

```bash
docker build \
  --build-arg GEMINI_API_KEY=your_actual_api_key_here \
  -t gcr.io/ai-professor-app/ai-professor:latest .
```

> ⚠️ Replace `your_actual_api_key_here` with your Gemini API key from AI Studio.
> ⚠️ Replace `ai-professor-app` with your actual Google Cloud project ID.

To verify the image built correctly, run it locally first:

```bash
docker run -p 8080:8080 gcr.io/ai-professor-app/ai-professor:latest
```

Then open http://localhost:8080 in your browser. If it works, stop the container (Ctrl+C) and continue.

---

## Step 6 — Push the Image to Google Container Registry

```bash
docker push gcr.io/ai-professor-app/ai-professor:latest
```

---

## Step 7 — Deploy to Cloud Run

```bash
gcloud run deploy ai-professor \
  --image gcr.io/ai-professor-app/ai-professor:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 512Mi \
  --cpu 1
```

When prompted, confirm the deployment. This takes about 1–2 minutes.

At the end you will see a URL like:
```
Service URL: https://ai-professor-xxxxxxxx-uc.a.run.app
```

That is your live app! 🎉

---

## Step 8 — (Optional) Set Up a Custom Domain

In the Google Cloud Console:
1. Go to **Cloud Run** → click your service
2. Click **"Manage Custom Domains"**
3. Follow the steps to map your own domain

---

## Quick Re-Deploy (for future updates)

Whenever you make changes to the app, just repeat Steps 5–7:

```bash
# Rebuild
docker build --build-arg GEMINI_API_KEY=your_key -t gcr.io/ai-professor-app/ai-professor:latest .

# Push
docker push gcr.io/ai-professor-app/ai-professor:latest

# Re-deploy
gcloud run deploy ai-professor \
  --image gcr.io/ai-professor-app/ai-professor:latest \
  --platform managed \
  --region us-central1
```

---

## Troubleshooting

| Problem | Solution |
|---|---|
| `permission denied` on docker push | Run `gcloud auth configure-docker` again |
| Build fails with missing module | Delete `node_modules` folder and rebuild |
| App shows blank page | Check that `GEMINI_API_KEY` was passed correctly in `--build-arg` |
| Cloud Run returns 403 | Make sure `--allow-unauthenticated` flag was included |
| API key not working | Verify the key at https://aistudio.google.com/apikey |

---

## Files Created for Deployment

- `Dockerfile` — Builds and serves the app using nginx
- `nginx.conf` — Configures nginx for React SPA routing on port 8080
- `.dockerignore` — Excludes unnecessary files from the Docker build
- `DEPLOY.md` — This guide
