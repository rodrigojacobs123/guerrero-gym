#!/bin/sh
# Corre las pruebas en Chromium y en WebKit (Safari) al mismo tiempo, cada una con su servidor.
PUERTO=5199 npx playwright test --project=chromium --output=test-results/chromium "$@" & a=$!
PUERTO=5198 npx playwright test --project=webkit --output=test-results/webkit "$@" & b=$!
wait $a; ea=$?
wait $b; eb=$?
[ $ea -eq 0 ] && [ $eb -eq 0 ]
