package com.example.myfirstappp.data.remote

import com.example.myfirstappp.data.Match
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

object SupabaseRepository {

    suspend fun saveMatchToCloud(match: Match): Boolean {
        return try {
            val jsonBody = Json.encodeToString(match)
            val response = SupabaseClient.httpClient.post("${SupabaseClient.SUPABASE_URL}/rest/v1/matches") {
                header("apikey", SupabaseClient.SUPABASE_SERVICE_ROLE_KEY)
                header("Authorization", "Bearer ${SupabaseClient.SUPABASE_SERVICE_ROLE_KEY}")
                header("Content-Type", "application/json")
                header("Prefer", "resolution=merge-duplicates")
                setBody(jsonBody)
            }
            response.status.isSuccess()
        } catch (e: Throwable) {
            e.printStackTrace()
            false
        }
    }
}
