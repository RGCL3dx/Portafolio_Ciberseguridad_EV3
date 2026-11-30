.PHONY: install start lint test verify audit stack-up stack-down stack-logs zap zap-full smoke

install:
	npm --prefix app ci

start:
	npm --prefix app start

lint:
	npm --prefix app run lint

test:
	npm --prefix app test

verify:
	node scripts/verify.mjs

audit:
	npm --prefix app audit --audit-level=high

stack-up:
	docker compose up -d --build

stack-down:
	docker compose down -v

stack-logs:
	docker compose logs -f --tail=100

zap:
	node scripts/zap-scan.mjs baseline

zap-full:
	node scripts/zap-scan.mjs full

smoke:
	node scripts/smoke-test.mjs
