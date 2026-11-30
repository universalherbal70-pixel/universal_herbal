FROM node:22-bookworm-slim
WORKDIR /app
COPY . .
RUN npm ci
EXPOSE 3000
CMD ["npm", "run", "dev", "--workspace=@herbal/web", "--", "--hostname", "0.0.0.0", "--port", "3000"]
