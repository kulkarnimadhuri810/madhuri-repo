variable "region"         { default = "ap-south-1" }
variable "app_name"       { default = "taskorbit" }
variable "container_port" { default = 8000 }
variable "image_tag"      { default = "latest" }
variable "desired_count"  { default = 2 }
variable "cpu"            { default = 256 }
variable "memory"         { default = 512 }
