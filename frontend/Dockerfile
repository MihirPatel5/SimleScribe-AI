# Build stage
FROM node:20 as build

# Set the working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the rest of the application code
COPY . .

# Build the application
RUN npm run build

# Production stage
FROM nginx:stable-alpine

# Remove default nginx configuration
RUN rm /etc/nginx/conf.d/default.conf

# Copy the custom nginx configuration as a template
COPY nginx.conf /etc/nginx/templates/default.conf.template

# Copy the built assets from the build stage
COPY --from=build /app/dist /usr/share/nginx/html

# Start nginx with guaranteed environment variable substitution and safety defaults
CMD ["sh", "-c", "export PROXY_API_URL=${PROXY_API_URL:-https://dental-note-ai-api-facb03337757.herokuapp.com} && envsubst '${PORT} ${PROXY_API_URL}' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'"]
