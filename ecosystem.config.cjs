// PM2 (Linux) — loto.miyukini-home.org : serveur statique (dist/) et SON tunnel cloudflared dedie.
//   pm2 start /srv/app/apps/lotterie/ecosystem.config.cjs ; pm2 save
// Recree le 2026-10-16 apres la migration Windows -> Linux (aucun ecosystem n'existait :
// le process etait lance a la main sous Windows).
module.exports = {
  apps: [
    {
      name: 'lotterie',
      script: 'server/static.mjs',
      args: ['--port', '3013'],
      cwd: __dirname,
      interpreter: 'node',
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      time: true,
    },
    {
      name: 'lotterie-tunnel',
      script: '/usr/local/bin/cloudflared',
      args: ['tunnel', '--no-autoupdate', '--config', '/etc/cloudflared/loto-config.yml', 'run'],
      interpreter: 'none',
      autorestart: true,
      restart_delay: 5000,
      time: true,
    },
  ],
};
