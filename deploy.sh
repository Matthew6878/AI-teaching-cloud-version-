#!/bin/bash
# ─────────────────────────────────────────────────────────────────
# AI-Professor-final-version  ·  Google Cloud Run Deployment Script
# ─────────────────────────────────────────────────────────────────
set -e

# ── Configuration ──────────────────────────────────────────────
PROJECT_ID="project-666"          # ← Verify this is your real GCP project ID
                                   #   Run: gcloud projects list
SERVICE_NAME="ai-professor-final-version"
REGION="us-central1"               # ← Change if preferred (e.g. us-west1)
IMAGE="gcr.io/${PROJECT_ID}/${SERVICE_NAME}"

# ── Load API key from .env.local ────────────────────────────────
if [ -f ".env.local" ]; then
  export $(grep -v '^#' .env.local | xargs)
  echo "✅ Loaded API key from .env.local"
else
  echo "❌ .env.local not found. Please create it with GEMINI_API_KEY=your_key"
  exit 1
fi

if [ -z "$GEMINI_API_KEY" ]; then
  echo "❌ GEMINI_API_KEY is empty in .env.local"
  exit 1
fi

# ── Step 1: Authenticate Docker with GCR ───────────────────────
echo ""
echo "🔐 Step 1: Configuring Docker auth for GCR..."
gcloud auth configure-docker --quiet

# ── Step 2: Build Docker image ─────────────────────────────────
echo ""
echo "🔨 Step 2: Building Docker image..."
docker build \
  --build-arg GEMINI_API_KEY="$GEMINI_API_KEY" \
  -t "$IMAGE" \
  .

echo "✅ Build complete: $IMAGE"

# ── Step 3: Push to Google Container Registry ──────────────────
echo ""
echo "📤 Step 3: Pushing image to GCR..."
docker push "$IMAGE"
echo "✅ Push complete"

# ── Step 4: Deploy to Cloud Run ────────────────────────────────
echo ""
echo "🚀 Step 4: Deploying to Cloud Run..."
gcloud run deploy "$SERVICE_NAME" \
  --image "$IMAGE" \
  --region "$REGION" \
  --platform managed \
  --allow-unauthenticated \
  --project "$PROJECT_ID"

echo ""
echo "✅ Deployment complete!"
echo "🌐 Your service: https://console.cloud.google.com/run/detail/${REGION}/${SERVICE_NAME}/metrics?project=${PROJECT_ID}"
