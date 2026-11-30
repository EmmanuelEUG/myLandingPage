---
slug: arquitectura-hexagonal-fastapi
title: "Arquitectura Hexagonal en FastAPI: aislando el dominio de SQLAlchemy, AWS S3 y HTTP"
excerpt: "Cómo estructurar puertos y adaptadores en Python para que las reglas de negocio tengan cero imports de frameworks y puedan probarse en milisegundos."
category: Backend
tags: [FastAPI, Hexagonal, Python, AWS]
author: Emmanuel Urbina Guerrero
cover_image: ""
reading_time_min: 5
show_toc: true
seo_title: "Arquitectura Hexagonal en FastAPI lista para AWS | Emmanuel Urbina"
seo_description: "Guía práctica de Puertos y Adaptadores en Python con FastAPI, SQLAlchemy, contratos RFC 9457 y pruebas unitarias puras."
published_at: 2026-11-04T16:30:00Z
---

## Por qué aislar el dominio

Cuando un backend crece desde un prototipo local con SQLite hasta un servicio SaaS en AWS con PostgreSQL y S3, acoplar los modelos de negocio a Pydantic o SQLAlchemy convierte cualquier migración en una reescritura riesgosa.

## Las cuatro capas de referencia

1. **domain/**: Dataclasses puras, Value Objects (`Slug`, `MetricsPeriod`), máquina de estados y excepciones de dominio sin imports externos.
2. **application/**: Contratos `typing.Protocol` (puertos) y casos de uso de propósito único.
3. **infrastructure/**: Adaptadores concretos para SQLAlchemy, JWT/PBKDF2, almacenamiento local o S3.
4. **entrypoints/http/**: Routers FastAPI, DTOs de borde y traducción uniforme de errores a RFC 9457 (`application/problem+json`).

### Contrato de almacenamiento desacoplado

```python title="application/ports/services.py"
class MediaStoragePort(Protocol):
    def save_file(self, filename: str, content: bytes, content_type: str) -> str: ...
    def delete_file(self, storage_key: str) -> None: ...
```

## Beneficio directo en pruebas

El módulo `domain/` debe poder verificarse mediante análisis AST asegurando cero imports de `fastapi`, `pydantic`, `sqlalchemy` o `boto3`.

Al depender de `Protocol` en los casos de uso, la suite unitaria corre contra repositorios en memoria en milisegundos, mientras las pruebas de integración validan HTTP real, SQLite/PostgreSQL y contratos RFC 9457.
