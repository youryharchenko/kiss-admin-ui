FROM golang:1.25.6-alpine AS builder
WORKDIR /app

RUN apk add --no-cache ca-certificates

COPY go.mod go.sum* ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/gateway .

FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata
COPY --from=builder /out/gateway /usr/local/bin/gateway

RUN mkdir -p /var/log/gateway /data

EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/gateway"]
