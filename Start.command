#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [ -f "$HOME/.nvm/nvm.sh" ]; then
  source "$HOME/.nvm/nvm.sh"
fi
if ! node -e "require('node:sqlite')" 2>/dev/null; then
 echo "Please install Node.js 24 LTS, or use npm start from the Terminal where you run n8n."
 read -r -p "Press Return to close."
 exit 1
fi
open -g -a Ollama 2>/dev/null || true
node server.js --open
