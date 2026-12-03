.PHONY: setup dev build lint test e2e record validate-corpus baseline baseline-mock baseline-replay eval-rehearsal eval eval-replay deploy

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

record:
	npx playwright test -c playwright.record.config.ts

baseline:
	npx tsx scripts/eval-b1.ts --live --providers $(PROVIDERS)

baseline-mock:
	npx tsx scripts/eval-b1.ts --mock

baseline-replay:
	npx tsx scripts/eval-b1.ts

eval-rehearsal:
	npx tsx scripts/eval-rehearsal.ts

eval:
	npx tsx scripts/eval.ts --live $(if $(SET),--set $(SET)) $(if $(SUBSET),--subset $(SUBSET))

eval-replay:
	npx tsx scripts/eval.ts $(if $(SET),--set $(SET)) $(if $(SUBSET),--subset $(SUBSET))

deploy:
	@echo "make $@: not available yet" >&2
	@exit 1
