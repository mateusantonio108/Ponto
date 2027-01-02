# Publicação Linux na rede local

Exemplo para Linux com systemd, Caddy e Node.js 24+. O exemplo usa o IP fixo 192.168.1.10. Substitua-o pelo IP real em `ponto.env` e no Caddyfile antes de iniciar.

## 1. Preparar

Instale Node.js 24+ em um caminho de sistema acessível ao serviço e Caddy. Consulte https://nodejs.org/en/download e https://caddyserver.com/docs/install. Confira `node --version` e `command -v node`. O serviço de exemplo usa `/usr/local/bin/node`. Ajuste `ExecStart` se o executável estiver em outro caminho de sistema. O serviço usa `ProtectHome=true`, então o Node precisa estar fora de diretórios pessoais.

Reserve o IP do servidor no roteador. Instale `rsync` se necessário. A partir da raiz do projeto, copie a versão atual para o diretório de instalação

```sh
sudo install -d /opt/ponto
sudo rsync -a --exclude='.git' --exclude='data' --exclude='.env' --exclude='.env.*' --exclude='node_modules' ./ /opt/ponto/
```

O comando preserva dados de uma instalação anterior. Para atualizar uma instalação existente, faça backup antes e reinicie o serviço após copiar os arquivos.

## 2. Configurar conta de serviço e banco

```sh
sudo useradd --system --user-group --home-dir /var/lib/ponto --shell /usr/sbin/nologin ponto
sudo install -d -o ponto -g ponto -m 0700 /var/lib/ponto
sudo install -d -m 0750 /etc/ponto
sudo cp /opt/ponto/deploy/linux/ponto.env.example /etc/ponto/ponto.env
sudo chmod 0600 /etc/ponto/ponto.env
sudo nano /etc/ponto/ponto.env
```

Se o usuário de sistema `ponto` já existir, confira-o e pule o `useradd`. Ajuste `PUBLIC_ORIGIN` para o IP escolhido, sem barra final.

Crie o administrador no banco de produção. Ajuste o caminho do Node se necessário

```sh
sudo -u ponto env PONTO_DB_PATH=/var/lib/ponto/ponto.sqlite /usr/local/bin/node /opt/ponto/scripts/db.js usuario
```

Escolha o perfil `admin` e uma senha de pelo menos 12 caracteres. Os dados existentes em outro banco não são migrados por esses comandos.

## 3. Instalar o serviço

```sh
sudo cp /opt/ponto/deploy/linux/ponto.service /etc/systemd/system/ponto.service
sudo systemctl daemon-reload
sudo systemctl enable --now ponto
sudo systemctl status ponto
```

Para consultar os logs, use `sudo journalctl -u ponto -f`.

## 4. Configurar HTTPS

Copie o bloco de `Caddyfile.example` para `/etc/caddy/Caddyfile`, substituindo o IP pelo mesmo de `PUBLIC_ORIGIN`. Se já houver outros sites no Caddyfile, preserve suas configurações e acrescente o bloco.

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

Permita a porta TCP 443 apenas na rede local, conforme o firewall da oficina. A porta 8090 fica em loopback. Não abra portas no roteador para a internet.

O `tls internal` cria uma autoridade certificadora local. Instale e marque como confiável o certificado raiz do Caddy em cada dispositivo autorizado para câmera e localização funcionarem. Na instalação padrão com systemd, ele fica em `/var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt`. Distribua somente o certificado público por um canal confiável e confira sua origem. Nunca distribua a chave privada da autoridade. Em iOS pode ser necessário habilitar confiança total nas configurações do dispositivo. Consulte https://caddyserver.com/docs/running.

Acesse `https://192.168.1.10` com o IP escolhido, entre como administrador e cadastre localização, funcionários e horários.

## 5. Backup

Faça backup protegido do diretório `/var/lib/ponto`. Para uma cópia simples consistente, pare o serviço antes de copiar e inicie-o novamente

```sh
sudo systemctl stop ponto
sudo cp -a /var/lib/ponto /caminho/seguro/backup-ponto
sudo systemctl start ponto
```

Guarde cópias fora do servidor, com acesso restrito, e teste a restauração. Para backups sem parada, utilize o mecanismo de backup do SQLite.

## 6. Backup diário

Após instalar o serviço, copie as unidades e ative o timer. Ajuste o caminho do Node em ambas as unidades caso necessário.

```sh
sudo cp /opt/ponto/deploy/linux/ponto-backup.service /etc/systemd/system/
sudo cp /opt/ponto/deploy/linux/ponto-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ponto-backup.timer
sudo systemctl start ponto-backup.service
sudo systemctl status ponto-backup.service
sudo systemctl list-timers ponto-backup.timer
```

A cópia verificada é gravada em `/var/lib/ponto/backups`. Copie os backups para armazenamento externo protegido e monitore espaço e falhas com `journalctl -u ponto-backup.service`. O timer usa o fuso do servidor. Defina retenção conforme a política da empresa.

## 7. Testar restauração

Abra uma cópia do backup em ambiente isolado com SQLite e execute `PRAGMA integrity_check;`. Confira usuários, batidas e anexos. Para restaurar em produção, faça uma cópia de segurança do estado atual, pare o serviço e substitua o banco por uma cópia verificada, garantindo que não existam arquivos WAL/SHM antigos associados ao banco restaurado. Ajuste proprietário e permissões antes de iniciar. Registre a operação e verifique o sistema após reiniciar.

## 8. Antes do uso oficial

Configure o endereço, coordenadas, fuso, contas e HTTPS confiável nos dispositivos. Sincronize o relógio do servidor com serviço de hora confiável. Teste câmera, GPS e acesso em celulares reais. A implantação técnica e a validação trabalhista dependem do ambiente e do responsável pela empresa. Consulte a seção de conformidade do README principal.
