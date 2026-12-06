#!/usr/bin/env node
// Injects the ruleset (the body of skills/parco/SKILL.md) as session context.
// PARCO=off disables it. Never throws: a broken hook must not break a session.
const fs = require('fs');
const path = require('path');
try {
  if (process.env.PARCO !== 'off') {
    const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'parco', 'SKILL.md'), 'utf8');
    const rules = skill.replace(/^---[\s\S]*?\n---\n/, '').trim();
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: process.argv[2] || 'SessionStart', additionalContext: rules },
    }));
  }
} catch (e) {}
