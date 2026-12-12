#!/bin/bash
set -euo pipefail
count=${1:?missing roster size}
[[ $count =~ ^([2-9]|1[0-2])$ ]]

# Multipass manages the guest over inbound SSH. Permit only replies on that
# connection. Apply both address families before accounts or task data exist.
cat > /usr/local/sbin/battle-royale-network <<'SCRIPT'
#!/bin/bash
set -euo pipefail
for filter in iptables ip6tables; do
  "$filter" -w -P FORWARD DROP
  "$filter" -w -N BR_EGRESS
  "$filter" -w -A BR_EGRESS -p tcp --sport 22 -m conntrack --ctstate ESTABLISHED --ctdir REPLY -j ACCEPT
  "$filter" -w -A BR_EGRESS -j DROP
  "$filter" -w -I OUTPUT 1 -j BR_EGRESS
done
SCRIPT
chmod 0755 /usr/local/sbin/battle-royale-network
cat > /etc/systemd/system/battle-royale-network.service <<'UNIT'
[Unit]
Description=Battle Royale guest egress restriction
DefaultDependencies=no
After=local-fs.target
Before=network-pre.target
Wants=network-pre.target
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/battle-royale-network
RemainAfterExit=yes
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now battle-royale-network.service

groupadd contestants
install -d -o root -g contestants -m 2770 /srv/arena
for ((i=1; i<=count; i++)); do
  account="fighter$i"
  useradd --create-home --user-group --groups contestants --shell /bin/bash "$account"
  chmod 0700 "/home/$account"
done
