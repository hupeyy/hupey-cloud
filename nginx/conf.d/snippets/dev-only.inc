# Dev hosts answer only Tailscale and the home network (D-363). Docker DNATs published
# IPv4 ports, so $remote_addr is the real client. IPv6 would arrive as the bridge gateway
# (the Docker networks are IPv4-only) and is denied.
allow 100.64.0.0/10;        # Tailscale
allow 192.168.1.0/24;       # home LAN (Pi wlan0 is 192.168.1.235/24)
deny all;
