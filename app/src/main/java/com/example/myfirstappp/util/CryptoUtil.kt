package com.example.myfirstappp.util

import android.util.Base64

object CryptoUtil {
    private const val SECRET_KEY = "SportsAppSecureKey2025"

    fun encrypt(value: String): String {
        return try {
            val combined = value.toByteArray(Charsets.UTF_8).mapIndexed { index, byte ->
                (byte.toInt() xor SECRET_KEY[index % SECRET_KEY.length].code).toByte()
            }.toByteArray()
            Base64.encodeToString(combined, Base64.URL_SAFE or Base64.NO_WRAP)
        } catch (_: Throwable) {
            value
        }
    }

    fun decrypt(encryptedValue: String): String {
        return try {
            val decoded = Base64.decode(encryptedValue, Base64.URL_SAFE or Base64.NO_WRAP)
            val original = decoded.mapIndexed { index, byte ->
                (byte.toInt() xor SECRET_KEY[index % SECRET_KEY.length].code).toByte()
            }.toByteArray()
            String(original, Charsets.UTF_8)
        } catch (_: Throwable) {
            encryptedValue
        }
    }
}
