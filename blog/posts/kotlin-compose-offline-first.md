---
slug: kotlin-compose-offline-first
title: "Kotlin y Jetpack Compose en campo: diseño de estado reactivo y apps resilientes para Android"
excerpt: "Lecciones construyendo GasTour y VarroaDoseCalc: StateFlow unidireccional, validación determinista y UX clara cuando la conectividad es intermitente."
category: "Android & Kotlin"
tags: [Kotlin, Jetpack Compose, Android, Offline-First]
author: Emmanuel Urbina Guerrero
cover_image: ./img/logo-kotlin.svg
reading_time_min: 5
show_toc: true
seo_title: "Kotlin y Jetpack Compose offline-first en campo | Emmanuel Urbina"
seo_description: "Arquitectura reactiva con StateFlow, ViewModel y Jetpack Compose aplicada en GasTour y VarroaDoseCalc."
published_at: 2026-11-19T11:15:00Z
---

## Flujo de datos unidireccional en Kotlin

Tanto en **GasTour** como en **VarroaDoseCalc**, el mayor riesgo de bugs en interfaz móvil aparece cuando múltiples pantallas mutan estado compartido sin una fuente única de verdad.

Adoptar **Jetpack Compose** junto a `ViewModel` y `StateFlow` inmutable permite modelar cada pantalla como una función pura del estado actual.

```kotlin title="DoseUiState.kt"
data class DoseUiState(
    val hiveWeightKg: String = "",
    val concentrationMg: Double = 0.0,
    val isValid: Boolean = false
)
```

## Validación determinista sin red

En **VarroaDoseCalc**, los cálculos de dosificación sanitaria se ejecutan localmente con reglas explícitas y límites seguros, evitando bloqueos en apiarios donde no existe cobertura celular.

> Cuando una herramienta se usa bajo el sol y con conectividad intermitente, la claridad tipográfica y la validación inmediata valen más que cualquier animación pesada.

## Separación de efectos secundarios

- Mantener la UI declarativa libre de llamadas Retrofit directas.
- Encapsular almacenamiento de sesión (`TokenManager`) y red tras interfaces de repositorio.
- Probar transformaciones de `UiState` sin emulador en pruebas unitarias JVM.
