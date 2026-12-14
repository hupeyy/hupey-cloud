Included by site files in `conf.d/`. The `.inc` extension keeps nginx's `conf.d/*.conf`
glob from loading them on their own, and the folder rides on the existing `conf.d` mount.
