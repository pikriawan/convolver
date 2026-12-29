"use client";

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile } from "@ffmpeg/util";
import { useEffect, useId, useRef, useState } from "react";
import { AudioPlayer } from "@/components/ui/audio-player";
import { Button } from "@/components/ui/button";
import { Field, FieldItem, FieldLabel } from "@/components/ui/field";
import { Fieldset } from "@/components/ui/fieldset";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ProgressButton } from "@/components/ui/progress-button";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { Slider, SliderValue } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";

export default function Convolver() {
    const ffmpegRef = useRef(new FFmpeg());
    const sourceId = useId();
    const customImpulseResponseId = useId();
    const [loaded, setLoaded] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [speed, setSpeed] = useState(1);
    const [prevSourceName, setPrevSourceName] = useState(null);
    const [sourceURL, setSourceURL] = useState(null);
    const [outputURL, setOutputURL] = useState(null);
    const [customImpulseResponseSelected, setCustomImpulseResponseSelected] = useState(false);
    const [progress, setProgress] = useState(null);
    const [progressMessage, setProgressMessage] = useState(null);

    useEffect(() => {
        function onLog({ message }) {
            console.log(message);
        }

        async function load() {
            setIsLoading(true);

            ffmpegRef.current.on("log", onLog);

            await ffmpegRef.current.load({
                coreURL: "/assets/ffmpeg-core.js",
                wasmURL: "/assets/ffmpeg-core.wasm"
            });

            setLoaded(true);
            setIsLoading(false);
        }

        load();

        return () => {
            ffmpegRef.current.off("log", onLog);
        };
    }, []);

    async function onSubmit(event) {
        event.preventDefault();

        if (!loaded || isLoading) {
            return;
        }

        const data = new FormData(event.target);
        const source = data.get("source");
        const impulseResponse = data.get("impulseResponse");
        const speed = data.get("speed");

        if (prevSourceName) {
            ffmpegRef.current.deleteFile(prevSourceName);
        }

        setPrevSourceName(source.name);

        setIsLoading(true);

        await ffmpegRef.current.writeFile(source.name, await fetchFile(source));

        let impulseResponseFile = null;

        switch (impulseResponse) {
            case "concert-hall":
                impulseResponseFile = "/impulse-responses/concert-hall.wav";
                break;
            case "tennis-court":
                impulseResponseFile = "/impulse-responses/tennis-court.wav";
                break;
            case "tower":
                impulseResponseFile = "/impulse-responses/tower.wav";
                break;
            case "auditorium":
                impulseResponseFile = "/impulse-responses/auditorium.wav";
                break;
            case "forest":
                impulseResponseFile = "/impulse-responses/forest.wav";
                break;
            case "custom":
                impulseResponseFile = data.get("customImpulseResponse");
                break;
        }

        const impulseResponseFileName = impulseResponse === "custom"
            ? data.get("customImpulseResponse").name
            : "impulse-response.wav";

        await ffmpegRef.current.writeFile(
            impulseResponseFileName,
            await fetchFile(impulseResponseFile)
        );

        function onProgress({ progress: _progress }) {
            if (_progress >= 0 && _progress <= 1) {
                setProgress(Math.round(_progress * 100));
                setProgressMessage(`Memproses (${Math.round(_progress * 100)})%`);
            }
        }

        ffmpegRef.current.on("progress", onProgress);

        await ffmpegRef.current.exec([
            "-i",
            source.name,
            "-i",
            impulseResponseFileName,
            "-filter_complex",
            `[0:a][1:a]afir,volume=10`,
            "-c:a",
            "libmp3lame",
            "-b:a",
            "320k",
            speed === "1" ? "output.mp3" : "convolution.mp3"
        ]);

        ffmpegRef.current.off("progress", onProgress);

        if (speed !== "1") {
            setProgressMessage("Menyesuaikan kecepatan");

            await ffmpegRef.current.exec([
                "-i",
                "convolution.mp3",
                "-filter_complex",
                `asetrate=44100*${speed},aresample=44100`,
                "-c:a",
                "libmp3lame",
                "-b:a",
                "320k",
                "output.mp3"
            ]);
        }

        setIsLoading(false);
        setProgress(null);
        setProgressMessage(null);

        if (sourceURL) {
            URL.revokeObjectURL(sourceURL);
        }

        setSourceURL(URL.createObjectURL(source));

        if (outputURL) {
            URL.revokeObjectURL(outputURL);
        }

        const outputData = await ffmpegRef.current.readFile("output.mp3");
        setOutputURL(URL.createObjectURL(new Blob([outputData.buffer], { type: "audio/mpeg" })));
    }

    return (
        <div className="flex flex-col gap-8 items-center">
            <Form className="w-full flex flex-col gap-6" onSubmit={onSubmit}>
                <Field>
                    <FieldLabel htmlFor={sourceId}>Masukkan audiomu</FieldLabel>
                    <Input type="file" id={sourceId} name="source" accept="audio/*" required />
                </Field>
                <Field className="gap-2" name="impulseResponse" render={(props) => <Fieldset {...props} />}>
                    <FieldLabel>Efek (impulse response)</FieldLabel>
                    <RadioGroup className="w-full" defaultValue="concert-hall" onChange={(event) => setCustomImpulseResponseSelected(event.target.value === "custom" || event.target.files)}>
                        <FieldItem>
                            <FieldLabel>
                                <Radio value="concert-hall" />
                                Aula konser
                            </FieldLabel>
                        </FieldItem>
                        <FieldItem>
                            <FieldLabel>
                                <Radio value="tennis-court" />
                                Lapangan tenis
                            </FieldLabel>
                        </FieldItem>
                        <FieldItem>
                            <FieldLabel>
                                <Radio value="tower" />
                                Menara
                            </FieldLabel>
                        </FieldItem>
                        <FieldItem>
                            <FieldLabel>
                                <Radio value="auditorium" />
                                Auditorium
                            </FieldLabel>
                        </FieldItem>
                        <FieldItem>
                            <FieldLabel>
                                <Radio value="forest" />
                                Hutan
                            </FieldLabel>
                        </FieldItem>
                        <FieldItem>
                            <Field className="w-full">
                                <FieldLabel>
                                    <Radio value="custom" />
                                    Kustom
                                </FieldLabel>
                                <Input className={customImpulseResponseSelected ? "" : "hidden"} type="file" id={customImpulseResponseId} name="customImpulseResponse" accept="audio/*" required={customImpulseResponseSelected} />
                            </Field>
                        </FieldItem>
                    </RadioGroup>
                </Field>
                <Field>
                    <input type="hidden" name="speed" value={speed} />
                    <Slider min={0.5} max={1.5} step={0.025} value={speed} onValueChange={(value) => setSpeed(value)}>
                        <div className="mb-2 flex items-center justify-between gap-1">
                            <FieldLabel>Kecepatan</FieldLabel>
                            <SliderValue />
                        </div>
                    </Slider>
                </Field>
                {loaded ? (
                    isLoading ? (
                        <ProgressButton progress={progress}>
                            <Spinner />
                            {progressMessage}
                        </ProgressButton>
                    ) : (
                        <Button type="submit">Terapkan</Button>
                    )
                ) : (
                    <Button variant="outline" disabled>
                        <Spinner />
                        Mengunduh aset
                    </Button>
                )}
            </Form>
            {sourceURL && outputURL && (
                <div className="w-full flex flex-col gap-6">
                    {sourceURL && (
                        <AudioPlayer src={sourceURL} title="Sebelum" downloadable />
                    )}
                    {outputURL && (
                        <AudioPlayer src={outputURL} title="Sesudah" downloadable />
                    )}
                </div>
            )}
        </div>
    );
}
