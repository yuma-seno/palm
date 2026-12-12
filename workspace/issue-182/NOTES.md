# Workaround notes — issue #182 (Japanese fonts missing in the environment)

`config.yaml` `environment.setup_commands` now installs `fonts-noto-cjk` via
`sudo apt-get`. This file documents the per-run fallback for when that has not
landed yet (or /tmp got wiped mid-run).

## Reproduction

```
fc-list :lang=ja | wc -l   # 0 without the fix
```

## Per-run fallback

```
npm i --no-save @expo-google-fonts/noto-sans-jp
cp node_modules/@expo-google-fonts/noto-sans-jp/*/NotoSansJP_*.ttf /tmp/font-ttf/fonts/
mkdir -p /tmp/font-ttf/cache
cat > /tmp/font.conf <<'EOF'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>/tmp/font-ttf/fonts</dir>
  <cachedir>/tmp/font-ttf/cache</cachedir>
</fontconfig>
EOF
FONTCONFIG_FILE=/tmp/font.conf chromium ... # headless render
```

Verified in run of #182: with the fallback, `FONTCONFIG_FILE=/tmp/font.conf
fc-list :lang=ja` counts 9 (the Noto Sans JP weights) and headless Chrome
rendered 「テスト日本語」 without tofu.

## Why /tmp is not enough

/tmp does not survive the run, and in the reporting run (#179) it was deleted
mid-run ~7 minutes after creation, breaking later screenshots. Hence the
setup_commands fix.
