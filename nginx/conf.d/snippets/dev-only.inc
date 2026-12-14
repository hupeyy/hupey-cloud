# Dev hosts answer only Tailscale and the home network (D-363). Docker DNATs
# published ports, so $remote_addr is the real client address here.
allow 100.64.0.0/10;        # Tailscale IPv4
allow fd7a:115c:a1e0::/48;  # Tailscale IPv6
allow 192.168.1.0/24;       # home LAN: confirm against the Pi's eth0/wlan0 subnet
deny all;
