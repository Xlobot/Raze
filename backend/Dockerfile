FROM python:3.12-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend files
COPY . .

# Expose application port
EXPOSE 5000

# Set environment
ENV FLASK_ENV=production
ENV PYTHONUNBUFFERED=1

# Run Flask
CMD ["python", "app.py"]
