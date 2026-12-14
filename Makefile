.DEFAULT_GOAL := help
.PHONY: help install env dev dev-lan mock mock-static build preview lint test test-cov test-e2e check api-types clean free-ports

PORT ?= 5173
MOCK_PORT ?= 5175
PREVIEW_PORTS ?= 4173 4174 5175

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[1m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install dependencies (npm ci when the lockfile exists)
	@if [ -f package-lock.json ]; then npm ci --legacy-peer-deps; else npm install --legacy-peer-deps; fi

env: ## Create .env.local from .env.example if it does not exist
	@if [ -f .env.local ]; then echo ".env.local already exists, left untouched"; \
	else cp .env.example .env.local && echo "Created .env.local: fill in the VITE_AUTH0_* values"; fi

dev: ## Run the dev server against the real backend and Auth0 (http://localhost:$(PORT))
	npm run dev -- --port $(PORT)

dev-lan: ## Dev server reachable from other devices on your network (phones, TV)
	npm run dev -- --host --port $(PORT)

mock: ## Dev server in preview mode: sample data and a fake session, no backend or Auth0
	VITE_PREVIEW_MOCK=true npm run dev -- --port $(PORT)

mock-static: ## Build and serve the preview-mode bundle on http://localhost:$(MOCK_PORT)
	VITE_PREVIEW_MOCK=true npx vite build --mode preview --outDir dist-preview --emptyOutDir
	npx vite preview --outDir dist-preview --port $(MOCK_PORT)

build: ## Type-check and build for production (dist/)
	npm run build

preview: build ## Build, then serve the production bundle locally
	npm run preview

lint: ## Run ESLint
	npm run lint

test: ## Run the Vitest suite
	npm test

test-cov: ## Run the Vitest suite with the coverage gate
	npm run test:coverage

test-e2e: ## Run the Playwright e2e suite (starts its own servers)
	npm run test:e2e

check: lint test-cov test-e2e build ## Everything that must pass before calling work done

api-types: ## Regenerate src/api/schema.d.ts from api/openapi.yaml
	npm run api:types

clean: ## Remove build output
	rm -rf dist dist-preview

free-ports: ## Stop whatever listens on the preview and e2e ports (4173, 4174, 5175)
	@for port in $(PREVIEW_PORTS); do \
		pids=$$(lsof -ti tcp:$$port -sTCP:LISTEN); \
		if [ -n "$$pids" ]; then kill $$pids && echo "$$port: stopped $$pids"; else echo "$$port: free"; fi; \
	done
