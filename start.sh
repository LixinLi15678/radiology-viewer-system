#!/bin/bash

echo "🏥 UPenn Tissue Lab - Radiology Image Viewer System"
echo "=================================================="
echo ""

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Error: Docker is not running"
    echo "Please start Docker Desktop and try again"
    exit 1
fi

echo "✅ Docker is running"
echo ""

# Check if docker compose is available (new style or old style)
DOCKER_COMPOSE_CMD=""
if command -v docker-compose &> /dev/null; then
    DOCKER_COMPOSE_CMD="docker-compose"
elif docker compose version &> /dev/null; then
    DOCKER_COMPOSE_CMD="docker compose"
else
    echo "❌ Error: docker compose is not available"
    echo "Please install Docker Desktop or docker-compose"
    exit 1
fi

echo "✅ Docker Compose is available"
echo ""

# Build and start services
echo "🚀 Starting services..."
echo ""
$DOCKER_COMPOSE_CMD up --build -d

echo ""
echo "⏳ Waiting for services to be ready..."
sleep 5

# Check if services are running
if $DOCKER_COMPOSE_CMD ps | grep -q "Up"; then
    echo ""
    echo "✅ Services started successfully!"
    echo ""
    echo "=================================================="
    echo "🌐 Access the application:"
    echo "=================================================="
    echo ""
    echo "  Frontend:  http://localhost:3000"
    echo "  Backend:   http://localhost:8000"
    echo "  API Docs:  http://localhost:8000/docs"
    echo ""
    echo "=================================================="
    echo "🛑 To stop services:"
    echo "=================================================="
    echo ""
    echo "  $DOCKER_COMPOSE_CMD down"
    echo ""
    echo "=================================================="
    echo ""
    echo "📋 View logs:"
    echo "  $DOCKER_COMPOSE_CMD logs -f backend"
    echo "  $DOCKER_COMPOSE_CMD logs -f frontend"
    echo ""
else
    echo ""
    echo "❌ Error: Services failed to start"
    echo "Check logs with: $DOCKER_COMPOSE_CMD logs"
    exit 1
fi
