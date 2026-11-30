---
slug: arquitectura-naskob-nasa-space-apps
title: "Cómo diseñamos NasKob para NASA Space Apps 2026: datos satelitales, Monte Carlo y PWA offline-first"
excerpt: "Arquitectura técnica detrás de NasKob · Rotación Resiliente: ingesta NASA POWER + GPM IMERG, regla agronómica RC5, simulación estocástica B=1000 y sincronización sin señal en campo."
category: Arquitectura
tags: [NASA Space Apps, FastAPI, PWA, Monte Carlo]
author: Emmanuel Urbina Guerrero
cover_image: ./img/logo-naskob.png
reading_time_min: 6
show_toc: true
seo_title: "Cómo diseñamos NasKob para NASA Space Apps 2026 | Emmanuel Urbina"
seo_description: "Arquitectura técnica de NasKob · Rotación Resiliente con NASA POWER, GPM IMERG, Monte Carlo B=1000, FastAPI y PWA offline-first."
published_at: 2026-10-18T14:00:00Z
---

## El problema en campo

En zonas rurales de Chiapas, tomar decisiones de rotación de cultivos bajo variabilidad climática extrema exige algo más que pronósticos genéricos de 5 días. Durante el **NASA Space Apps Challenge 2026**, diseñamos **NasKob · Rotación Resiliente** para convertir 25 años de observación satelital en planes agronómicos accionables incluso sin conectividad.

> Mención Honorífica · Sede Chiapas 2026: el jurado destacó la combinación de rigor científico en el modelado agroclimático, operación offline-first y explicabilidad para productores.

## Arquitectura desacoplada en dos repositorios

Dividimos el sistema en un cliente PWA hexagonal (`naskob-frontend` en React 19 + TypeScript 5.7 + Vite 6) y un motor analítico asíncrono (`naskov-api` en FastAPI 0.163 + SQLAlchemy 2.1).

- **Ingesta satelital 2001–2025:** Combinamos variables diarias `PRECTOTCORR`, `T2M_MIN` y `T2M_MAX` de NASA POWER con estimaciones de precipitación GPM IMERG.
- **Regla agronómica RC5:** Filtramos secuencias de cultivo incompatibles para evitar agotamiento de nitrógeno y ciclos recurrentes de plagas.
- **Simulación Monte Carlo (B=1000):** Evaluamos mil trayectorias climáticas perturbadas para cuantificar probabilidad de éxito y riesgo hídrico.

### Pipeline de evaluación agroclimática

```python title="naskov-api/pipeline_resiliencia.py"
def evaluate_rotation_resilience(climate_series, candidates, n_sim=1000):
    compatible = apply_rc5_rotation_rule(candidates)
    deterministic = score_multicriteria(climate_series, compatible)
    return run_monte_carlo_ensemble(climate_series, deterministic, b=n_sim)
```

## Resiliencia offline-first y explicabilidad

El productor puede delimitar su parcela con MapLibre/Leaflet y `@turf/turf` sin señal móvil; Workbox precarga la interfaz y sincroniza los análisis cuando recupera cobertura. Al recibir los resultados cuantitativos, Google Gemini Flash Lite traduce las distribuciones estadísticas a recomendaciones claras en español.

> La tecnología satelital solo genera impacto local cuando sobrevive a la última milla sin internet.
