import os
from gradio_client import Client, handle_file

def space():
    return Client("Hritik004/periodx", token=os.environ["HF_TOKEN"])

def run_predict(image_path):
    return space().predict(handle_file(image_path), api_name="/predict")

def run_chat(prompt, history=None, report=None):
    return space().predict({"prompt": prompt, "history": history or [], "report": report},
                           api_name="/chat")
