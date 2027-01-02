#!/bin/bash
# Gets a trusted certificate for each site, then turns on the redirect to https.
# Safe to run again: everything that already works is left as it is.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

CERT_MANAGER_VERSION=v1.22.0
CERT_MANAGER_SHA256=31988d40b809e2a07393c3fbcb954601bc262fb50e2c6bfb394f8acf57a348fd

install_cert_manager() {
  if kubectl get crd certificates.cert-manager.io > /dev/null 2>&1; then
    echo "cert-manager is already installed."
    return
  fi
  echo "Installing cert-manager $CERT_MANAGER_VERSION"
  local file
  file=$(mktemp)
  curl -fsSL --retry 3 -o "$file" \
    "https://github.com/cert-manager/cert-manager/releases/download/$CERT_MANAGER_VERSION/cert-manager.yaml" &&
    echo "$CERT_MANAGER_SHA256  $file" | sha256sum --check --quiet &&
    kubectl apply -f "$file" > /dev/null &&
    kubectl rollout status deployment/cert-manager-webhook -n cert-manager --timeout=180s
}

# cert-manager needs a few more seconds after its start before it accepts objects
apply_with_retry() {
  local attempt
  for attempt in {1..12}; do
    kubectl apply -f "$1" && return
    sleep 5
  done
  return 1
}

# Prints the final address and succeeds only with a trusted certificate
final_address() {
  curl -fsSL --max-time 15 --retry 6 --retry-delay 5 --retry-all-errors -o /dev/null -w '%{url_effective}' "$1"
}

secure_site() {
  local site=$1 namespace=$2 host=$3
  apply_with_retry "$site-certificate.yaml" || return 1
  if ! kubectl wait --for=condition=Ready "certificate/$site-tls" -n "$namespace" --timeout=300s; then
    kubectl describe certificate,certificaterequest,order,challenge -n "$namespace" | tail -n 60
    return 1
  fi
  final_address "https://$host/" > /dev/null || return 1

  kubectl get crd middlewares.traefik.io > /dev/null || return 1
  kubectl apply -f "$site-redirect.yaml" || return 1
  sleep 5
  if [[ "$(final_address "http://$host/")" != https://* ]]; then
    echo "The redirect does not work. Removing it again."
    kubectl delete ingress "$site-https-redirect" -n "$namespace"
    return 1
  fi
  echo "$host is secure."
}

if ! install_cert_manager || ! apply_with_retry issuer.yaml; then
  echo "::warning::HTTPS: cert-manager could not be set up. The site works as before."
  exit 1
fi

result=0
secure_site needmap rikili001 needmap.rikili.org ||
  { echo "::warning::HTTPS is not ready for needmap.rikili.org. See the log of this step."; result=1; }
secure_site grafana monitoring grafana.needmap.rikili.org ||
  { echo "::warning::HTTPS is not ready for grafana.needmap.rikili.org. See the log of this step."; result=1; }
exit $result
