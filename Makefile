.PHONY: setup dev build lint test e2e eval eval-replay deploy

setup:
	npm ci
	npm run types
	npm run db:migrate:local
	npx playwright install chromium

dev:
	npm run dev

build:
	npm run build

lint:
	npm run lint

test:
	npm test

e2e:
	npm run e2e

eval eval-replay deploy:
	@echo "make $@: not available yet" >&2
	@exit 1
