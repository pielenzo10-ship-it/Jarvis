# Jarvis

Application IA Jarvis : interface de chat sombre avec sphère de particules, agent Mistral, connecteur GitHub et validations humaines pour les actions.

## Développement

```bash
cd jarvis
export PATH="$HOME/.mistral/bin:$HOME/.bun/bin:$PATH"
bun run install-all
mistral dev --no-open
```

La page locale est servie par la gateway Mistral Apps.

## Vérifications

```bash
cd jarvis
bun run check
bash tools/uv.sh run --all-packages pytest apps/api/tests/test_chat.py apps/agent/tests
```

## Déploiement

Après avoir poussé le code sur GitHub et configuré les secrets dans Mistral Studio :

```bash
cd jarvis
mistral deploy --name jarvis --yes
```
