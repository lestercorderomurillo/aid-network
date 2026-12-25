# Roadmap

The first version models an initiative as a reusable container with a name, purpose, and support type. Each report belongs to one initiative. This enables multiple community support systems using one app.

## Next: configurable systems

Add configurable report fields, locations, workflow states, and permissions per initiative. Store versioned form schemas alongside initiatives so older reports remain readable after form changes. Introduce pagination and server-side filtering as the dataset grows.

## Next: shared use

Add sign-in and ownership checks, roles for initiative moderators, an audit trail, reporting and removal requests, retention rules, and contact visibility settings. Add secure hosting, backups, image decoding and re-encoding, upload limits, and moderation before allowing public submissions. These features are not included in the local MVP.

## Future: assistance with search

Start with AI-assisted extraction of descriptive attributes from pet photos and user-reviewed descriptions. Use text, location, and dates to suggest potentially relevant reports. Show why a report matched and let a person decide whether it is relevant. Evaluate pet-image similarity with an opt-in dataset before exposing it to users.

For missing-person reports, prioritize authorized text descriptions and information submitted by families or responsible organizations. Keep identity confirmation with people and appropriate organizations. This MVP does not implement biometric identification, facial recognition, identity matching, or automatic claims of a match.
