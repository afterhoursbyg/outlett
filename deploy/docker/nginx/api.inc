# Resolve on requests so recreating the API container does not leave a stale upstream.
resolver 127.0.0.11 valid=10s ipv6=off;

client_max_body_size 2m;
proxy_http_version 1.1;
proxy_set_header Host $host;
proxy_set_header X-Outlett-Client-IP $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;

location = /readyz {
    return 404;
}

location /socket.io/ {
    proxy_pass $outlett_api;
    # Defining headers in this location overrides inheritance from the server.
    proxy_set_header Host $host;
    proxy_set_header X-Outlett-Client-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $outlett_connection;
    proxy_buffering off;
    proxy_read_timeout 75s;
}

location / {
    proxy_pass $outlett_api;
}
