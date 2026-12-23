package expo.modules.receiptscanner

import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.IntentSender
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.android.gms.tasks.Task
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import expo.modules.kotlin.types.Enumerable
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine

/** How the document camera stands, as `DocumentCamera` in receipt-scanner.ts says. */
internal enum class CameraState(val value: String) : Enumerable {
  READY("ready"), NOT_DOWNLOADED("notDownloaded"), NONE("none")
}

/** Google's document scanner, which Google Play services download and run (ADR-0085). */
internal object DocumentCamera {
  /** The 1.7 GB that Google's guide asks for, as the smaller of the two that it can mean. */
  private const val LEAST_MEMORY = 1_700_000_000L

  private fun scanner(limit: Int = 1) = GmsDocumentScanning.getClient(
    GmsDocumentScannerOptions.Builder()
      .setGalleryImportAllowed(false)
      .setPageLimit(limit)
      .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
      .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_BASE)
      .build()
  )

  suspend fun find(context: Context): CameraState {
    val memory = ActivityManager.MemoryInfo()
    context.getSystemService(ActivityManager::class.java).getMemoryInfo(memory)
    if (memory.totalMem < LEAST_MEMORY) return CameraState.NONE
    val services = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context)
    if (services != ConnectionResult.SUCCESS) return without(services) ?: throw ReceiptException()
    return try {
      val answer = ModuleInstall.getClient(context).areModulesAvailable(scanner()).answer()
      if (answer.areModulesAvailable()) CameraState.READY else CameraState.NOT_DOWNLOADED
    } catch (error: ApiException) {
      without(error.status.connectionResult?.errorCode ?: error.statusCode) ?: throw error
    }
  }

  /** What it means for the camera that Google Play services cannot be used. Null when it says nothing. */
  private fun without(reason: Int) = when (reason) {
    ConnectionResult.SERVICE_VERSION_UPDATE_REQUIRED,
    ConnectionResult.SERVICE_UPDATING -> CameraState.NOT_DOWNLOADED
    ConnectionResult.SERVICE_MISSING,
    ConnectionResult.SERVICE_DISABLED,
    ConnectionResult.SERVICE_INVALID -> CameraState.NONE
    else -> null
  }

  /** At once, and over mobile data too: `deferredInstall` would wait for Wi-Fi and an idle phone. */
  suspend fun download(context: Context) {
    val request = ModuleInstallRequest.newBuilder().addApi(scanner()).build()
    ModuleInstall.getClient(context).installModules(request).answer()
  }

  /** What opens it, for at most `limit` pages. */
  suspend fun opening(activity: Activity, limit: Int): IntentSender =
    scanner(limit).getStartScanIntent(activity).answer()
}

/** Waits without holding a thread: Google Play services may never answer. */
private suspend fun <T> Task<T>.answer(): T = suspendCancellableCoroutine { waiting ->
  addOnSuccessListener { waiting.resume(it) }
  addOnFailureListener { waiting.resumeWithException(it) }
  addOnCanceledListener { waiting.cancel() }
}
