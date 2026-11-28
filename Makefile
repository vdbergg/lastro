.PHONY: setup dev build lint test e2e validate-corpus baseline baseline-mock baseline-replay eval eval-replay deploy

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

validate-corpus:
	npm run validate-corpus

e2e:
	npm run e2e

baseline:
	npx tsx scripts/eval-b1.ts --live --providers $(PROVIDERS)

baseline-mock:
	npx tsx scripts/eval-b1.ts --mock

baseline-replay:
	npx tsx scripts/eval-b1.ts

eval eval-replay deploy:
	@echo "make $@: not available yet" >&2
	@exit 1
