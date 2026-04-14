.PHONY: install dev backend frontend setup

# Install all dependencies
install:
	cd backend && pip install -r requirements.txt
	cd frontend && npm install

# Start both servers (requires two terminals, or use: make dev &)
dev:
	@echo "Start backend:  make backend"
	@echo "Start frontend: make frontend"

backend:
	cd backend && uvicorn app.main:app --reload --port 8000

frontend:
	cd frontend && npm run dev

# Copy env files
setup:
	cp backend/.env.example backend/.env
	cp frontend/.env.local.example frontend/.env.local
	@echo "Edit backend/.env with your Ollama settings"
	@echo "Run: ollama pull llama3.1:8b"
