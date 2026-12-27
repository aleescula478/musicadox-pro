package com.musicadox.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.StreamInfo;

import java.util.Comparator;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "NativeAudio")
public class NativeAudioPlugin extends Plugin {
    private static boolean initialized = false;
    private final ExecutorService executor = Executors.newCachedThreadPool();

    private synchronized void ensureInit() {
        if (!initialized) {
            NewPipe.init(OkHttpDownloader.getInstance());
            initialized = true;
        }
    }

    @PluginMethod
    public void getAudioStream(PluginCall call) {
        String videoId = call.getString("videoId");
        if (videoId == null || videoId.trim().isEmpty()) {
            call.reject("Falta videoId");
            return;
        }

        executor.execute(() -> {
            try {
                ensureInit();
                String videoUrl = "https://www." + "youtube.com" + "/watch" + "?v=" + videoId.trim();
                StreamInfo streamInfo = StreamInfo.getInfo(ServiceList.YouTube, videoUrl);
                List<AudioStream> audioStreams = streamInfo.getAudioStreams();

                if (audioStreams == null || audioStreams.isEmpty()) {
                    call.reject("No se encontraron flujos de audio");
                    return;
                }

                // Priorizar formato M4A/MP4 compatible con Android y mayor bitrate
                AudioStream bestStream = audioStreams.stream()
                        .filter(s -> s.getContent() != null && !s.getContent().isEmpty())
                        .max(Comparator.comparingInt((AudioStream s) -> {
                            String fmt = s.getFormat() != null ? s.getFormat().getName().toLowerCase() : "";
                            return fmt.contains("m4a") || fmt.contains("mp4") ? 1000 : 0;
                        }).thenComparingInt(AudioStream::getAverageBitrate))
                        .orElse(audioStreams.get(0));

                JSObject ret = new JSObject();
                ret.put("url", bestStream.getContent());
                ret.put("mimeType", bestStream.getFormat() != null ? bestStream.getFormat().getMimeType() : "audio/mp4");
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Error nativo extrayendo audio: " + e.getMessage(), e);
            }
        });
    }
}
