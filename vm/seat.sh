#!/bin/bash
# Entered by systemd as root only to build a fresh, private filesystem. No
# challenge text or model input is read until privileges have been dropped.
set -euo pipefail
[[ $# == 2 && $1 =~ ^([1-9]|1[0-2])$ && $2 =~ ^[a-f0-9-]{36}$ ]]
uid=$(id -u "fighter$1")
gid=$(id -g "fighter$1")
[[ $uid =~ ^[1-9][0-9]*$ && $gid =~ ^[1-9][0-9]*$ ]]
jail=/run/br-seat
mkdir -p "$jail"
mount -t tmpfs -o size=32M,nr_inodes=4096,nosuid,nodev tmpfs "$jail"
mkdir "$jail"/{usr,dev,etc,arena,tmp,inbox}
# Windows Multipass accepts one-shot transfers even when exec cannot forward
# line-oriented stdin. Each seat sees only its own read-only delivery directory.
mailbox="/home/ubuntu/seat-$2"
mkdir -m 0755 "$mailbox"
chown ubuntu:ubuntu "$mailbox"
mount --bind "$mailbox" "$jail/inbox"
mount -o remount,bind,ro,nosuid,nodev,noexec "$jail/inbox"
mount --bind /usr "$jail/usr"
mount -o remount,bind,ro,nosuid,nodev "$jail/usr"
for link in bin lib lib64 sbin; do
  if [[ -d /usr/$link ]]; then ln -s "usr/$link" "$jail/$link"; fi
done
for device in null zero urandom; do
  touch "$jail/dev/$device"
  mount --bind "/dev/$device" "$jail/dev/$device"
done
chown "$uid:$gid" "$jail/arena" "$jail/tmp"
# No guest home, credential, management socket, /proc or host mount in here.
exec chroot --userspec="$uid:$gid" --groups="$gid" "$jail" \
  /usr/bin/setpriv --no-new-privs /usr/bin/env -i HOME=/arena PATH=/usr/bin:/bin LANG=C.UTF-8 \
  /usr/bin/python3 -I -B -u /usr/local/lib/live.py "$1"
