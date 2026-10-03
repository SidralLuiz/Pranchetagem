package com.example.myfirstappp.data.remote

import io.ktor.client.*
import io.ktor.client.engine.android.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.serialization.kotlinx.json.*
import kotlinx.serialization.json.Json

object SupabaseClient {
    const val SUPABASE_URL = "https://lblcwtlekgkzgsbagqky.supabase.co"
    const val SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxibGN3dGxla2dremdzYmFncWt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMjMyNzIsImV4cCI6MjEwNjU5OTI3Mn0.h9B4R4gyP2hLyphZwqH-yN2RTXnhY3vUSrOlp5qfkEE"
    const val SUPABASE_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxibGN3dGxla2dremdzYmFncWt5Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MTAyMzI3MiwiZXhwIjoyMTA2NTk5MjcyfQ.kiV63fglERYpsIAFRsHGXFuObM3zX6MImhOLuqSOTTQ"

    val httpClient = HttpClient(Android) {
        install(ContentNegotiation) {
            json(Json {
                ignoreUnknownKeys = true
                isLenient = true
            })
        }
    }
}
