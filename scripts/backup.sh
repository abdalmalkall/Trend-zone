#!/usr/bin/env bash
set -eu
umask 077
b=backups/store-$(date +%Y%m%d-%H%M%S)
mkdir -p backups
mkdir "$b"
tar --exclude=node_modules --exclude=dist --exclude='*.db*' -czf "$b/source.tgz" client server scripts README.md PHASE2_REPORT.md screenshots package*.json eslint.config.mjs .gitignore PROJECT_PROGRESS.md
python3 -c "import sqlite3;sqlite3.connect('file:server/prisma/fashion.db?mode=ro',uri=True).backup(sqlite3.connect('$b/fashion.db'))"
gzip -t "$b/source.tgz"
echo "$b"
