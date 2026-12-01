FROM mcr.microsoft.com/playwright:v1.49.0-noble

ENV DEBIAN_FRONTEND=noninteractive TZ=Europe/Berlin
RUN apt-get update && apt-get install -y --no-install-recommends \
      xvfb x11vnc novnc websockify fluxbox tzdata fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev && npx playwright install chromium
COPY src ./src
COPY public ./public
COPY data/kalender.yaml data/config.example.yaml ./defaults/
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV DATA_DIR=/data DISPLAY=:99 SCREEN=1440x900x24
EXPOSE 8080 6080
ENTRYPOINT ["/entrypoint.sh"]
