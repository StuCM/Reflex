---
id: 059
slug: an-actors-bio-under-their-posters
status: draft
branch: crew/059-an-actors-bio-under-their-posters
model: sonnet
env: laptop
rounds: 0
work: actors-in-place
files: []
---

# An actor's bio under their posters

## Goal
Stub. 058 shipped the actor row with name, born/died/place and a credit count, but no bio paragraph: TmdbPerson (types/plex.d.ts) has no biography field and src/api/tmdb.ts person() drops it. Add biography (clamped to ~3 lines) to the about block on both pages. Stuart asked for "the name and description and some info about the actor".
