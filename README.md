# luci-theme-playstation2

An OpenWrt LuCI theme inspired by the PlayStation 2 UI.

## Repository layout

This repository is a standalone OpenWrt feed. The package itself lives in the
`luci-theme-playstation2/` subdirectory: the OpenWrt feed scanner expects
packages as subdirectories of the feed root.

## Usage in an OpenWrt build tree

Add to `feeds.conf.default` (adjust the local path if needed):

    src-link playstation2 /home/sam/Work/luci-theme-playstation2

Then run:

    ./scripts/feeds update playstation2
    ./scripts/feeds install playstation2

The package Makefile includes `$(TOPDIR)/feeds/luci/luci.mk` directly, so it
does not need to be copied into the upstream `luci` feed.

## Boot animation

The login page boot animation is a WebGL port of the Shadertoy shader
"PS2 Startup Screen" by Rex109: https://www.shadertoy.com/view/XXsXRl

- `luci-theme-playstation2/htdocs/luci-static/playstation2/ps2-boot.js` - GLSL and WebGL runtime
- `luci-theme-playstation2/htdocs/luci-static/playstation2/ps2-boot-texture.jpg` - original Shadertoy texture
- `luci-theme-playstation2/htdocs/luci-static/playstation2/ps2-boot.html` - standalone preview page
- `luci-theme-playstation2/luasrc/view/themes/playstation2/sysauth.htm` - login page with the animation
