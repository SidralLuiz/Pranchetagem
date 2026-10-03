package com.example.myfirstappp.data.remote

import com.example.myfirstappp.data.AuthRequest
import com.example.myfirstappp.data.AuthResponse
import com.example.myfirstappp.data.Match
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

object SupabaseRepository {

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    suspend fun signUp(authRequest: AuthRequest): Result<AuthResponse> {
        return try {
            val jsonBody = json.encodeToString(authRequest)
            val response = SupabaseClient.httpClient.post("${SupabaseClient.SUPABASE_URL}/auth/v1/signup") {
                header("apikey", SupabaseClient.SUPABASE_ANON_KEY)
                header("Content-Type", "application/json")
                setBody(jsonBody)
            }
            val responseText = response.bodyAsText()
            val authResponse = json.decodeFromString<AuthResponse>(responseText)
            if (response.status.isSuccess() && authResponse.accessToken != null) {
                Result.success(authResponse)
            } else if (response.status.isSuccess() && authResponse.user != null) {
                Result.success(authResponse)
            } else {
                val errorMsg = authResponse.errorDescription ?: authResponse.msg ?: authResponse.error ?: "Falha ao criar conta"
                Result.failure(Exception(errorMsg))
            }
        } catch (e: Throwable) {
            e.printStackTrace()
            Result.failure(e)
        }
    }

    suspend fun signIn(authRequest: AuthRequest): Result<AuthResponse> {
        return try {
            val jsonBody = json.encodeToString(authRequest)
            val response = SupabaseClient.httpClient.post("${SupabaseClient.SUPABASE_URL}/auth/v1/token?grant_type=password") {
                header("apikey", SupabaseClient.SUPABASE_ANON_KEY)
                header("Content-Type", "application/json")
                setBody(jsonBody)
            }
            val responseText = response.bodyAsText()
            val authResponse = json.decodeFromString<AuthResponse>(responseText)
            if (response.status.isSuccess() && authResponse.accessToken != null) {
                Result.success(authResponse)
            } else {
                val errorMsg = authResponse.errorDescription ?: authResponse.msg ?: authResponse.error ?: "E-mail ou senha inválidos"
                Result.failure(Exception(errorMsg))
            }
        } catch (e: Throwable) {
            e.printStackTrace()
            Result.failure(e)
        }
    }

    suspend fun saveMatchToCloud(match: Match, token: String? = null): Boolean {
        return try {
            val jsonBody = json.encodeToString(match)
            val bearerToken = token ?: SupabaseClient.SUPABASE_SERVICE_ROLE_KEY
            val response = SupabaseClient.httpClient.post("${SupabaseClient.SUPABASE_URL}/rest/v1/matches") {
                header("apikey", SupabaseClient.SUPABASE_ANON_KEY)
                header("Authorization", "Bearer $bearerToken")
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
